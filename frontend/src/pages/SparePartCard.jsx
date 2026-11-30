// frontend\src\pages\SparePartCard.jsx
import { Box, Heading, Text, Button } from "@chakra-ui/react";

const SparePartCard = ({ sparePart }) => {
    const textColor = '#f1f6fe';
    return (
		<Box
			shadow='lg'
			rounded='lg'
			overflow='hidden'
			transition='all 0.3s'
			_hover={{ transform: "translateY(-5px)", shadow: "xl" }}
		>
			<Box p={4}>
				<Heading as='h3' size='md' mb={2}>
					{sparePart.name}
				</Heading>

				<Text fontSize='l' color={textColor} margin={1}>
					Model: {sparePart.model}
				</Text>

				<Text fontSize='l' color={textColor} margin={1}>
					{sparePart.price} rupees
				</Text>
				
				<Text fontSize='l' color={textColor} margin={1}>
					In stock: {sparePart.stock}
				</Text>

                <Text fontSize='l' color={textColor} margin={1}>
					Type: {sparePart.type}
				</Text>

				<Button
					fontSize='xl'
					my={4}
					// isDisabled={sparePart.status.toLowerCase() !== "available"}
				>
					{/* {sparePart.status.toLowerCase() === "available" ? "Buy" : "Not Available"} */"Buy"}
				</Button>
            </Box>
        </Box>
    );
}

export default SparePartCard;